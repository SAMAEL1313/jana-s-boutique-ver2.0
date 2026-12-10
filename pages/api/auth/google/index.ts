import crypto from "node:crypto";
import { apiHandler, appUrl } from "@/lib/api";
import { GOOGLE_STATE_COOKIE, googleAuthUrl, googleConfig, googleRedirectUri } from "@/lib/google";
import { safeNext } from "@/lib/nextPath";

/** Sends the visitor to Google to choose an account. ?next= is where to return after signing in. */
export default apiHandler({
  async GET(req, res) {
    const config = googleConfig();
    if (!config) return res.redirect(302, "/auth?form=login&error=google_unavailable");

    const state = crypto.randomBytes(16).toString("hex");
    const next = safeNext(req.query.next) ?? "/";
    const cookie = [
      `${GOOGLE_STATE_COOKIE}=${encodeURIComponent(`${state}|${next}`)}`,
      "Path=/api/auth/google",
      "HttpOnly",
      "SameSite=Lax",
      "Max-Age=600",
      ...(process.env.NODE_ENV === "production" ? ["Secure"] : []),
    ].join("; ");
    res.setHeader("Set-Cookie", cookie);
    return res.redirect(302, googleAuthUrl(config.clientId, googleRedirectUri(appUrl(req)), state));
  },
});

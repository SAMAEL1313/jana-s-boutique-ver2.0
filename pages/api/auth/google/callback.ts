import crypto from "node:crypto";
import type { NextApiResponse } from "next";
import { apiHandler, appUrl, str } from "@/lib/api";
import { isAdminEmail, setSessionCookie } from "@/lib/auth";
import { GOOGLE_STATE_COOKIE, googleConfig, googleRedirectUri, profileToUser, readStateCookie } from "@/lib/google";
import { safeNext } from "@/lib/nextPath";
import { supabase, unwrap } from "@/lib/supabase";
import type { Row } from "@/types/supabase";

const fail = (res: NextApiResponse, reason: string) => res.redirect(302, `/auth?form=login&error=${reason}`);

/** Adds a header that clears the state cookie, keeping any cookie already set (the session). */
function clearStateCookie(res: NextApiResponse) {
  const existing = res.getHeader("Set-Cookie");
  const cookies = Array.isArray(existing) ? existing : existing ? [String(existing)] : [];
  res.setHeader("Set-Cookie", [...cookies, `${GOOGLE_STATE_COOKIE}=; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=0`]);
}

/** Google sends the visitor back here with a one-time code. */
export default apiHandler({
  async GET(req, res) {
    const config = googleConfig();
    if (!config) return fail(res, "google_unavailable");

    const saved = readStateCookie(req.cookies[GOOGLE_STATE_COOKIE]);
    const state = str(req.query.state);
    const code = str(req.query.code);
    clearStateCookie(res);
    // The state must match the one we set, so another site can't start a sign-in for this browser.
    if (
      !saved ||
      !code ||
      state.length !== saved.state.length ||
      !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(saved.state))
    ) {
      return fail(res, "google_failed");
    }

    // Swap the code for an access token, then ask Google who signed in.
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: googleRedirectUri(appUrl(req)),
        grant_type: "authorization_code",
      }),
    });
    if (!tokenResponse.ok) {
      console.error("Google token exchange failed:", tokenResponse.status, await tokenResponse.text());
      return fail(res, "google_failed");
    }
    const { access_token: accessToken } = (await tokenResponse.json()) as { access_token?: string };
    const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const profile = profileToUser(profileResponse.ok ? await profileResponse.json() : null);
    if (!profile) return fail(res, "google_failed");
    // The admin signs in only with ADMIN_EMAIL / ADMIN_PASSWORD.
    if (isAdminEmail(profile.email)) return fail(res, "google_admin");

    // Same Google account as before, else the account with this (Google-verified) email, else a new one.
    const known = unwrap(await supabase.from("users").select("*").eq("google_sub", profile.googleSub).maybeSingle());
    const byEmail = known
      ? null
      : unwrap(await supabase.from("users").select("*").eq("email", profile.email).maybeSingle());
    const user: Row<"users"> | null =
      known ??
      (byEmail
        ? unwrap(
            await supabase.from("users").update({ google_sub: profile.googleSub }).eq("id", byEmail.id).select().single()
          )
        : unwrap(
            await supabase
              .from("users")
              .insert({
                email: profile.email,
                first_name: profile.firstName,
                last_name: profile.lastName,
                password_hash: null,
                google_sub: profile.googleSub,
              })
              .select()
              .single()
          ));
    if (!user) return fail(res, "google_failed");
    if (user.is_admin) return fail(res, "google_admin");

    setSessionCookie(res, user);
    clearStateCookie(res);
    return res.redirect(302, safeNext(saved.next) ?? "/");
  },
});

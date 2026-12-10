/** Google sign-in (OAuth 2.0 authorization code flow), without extra packages. */

export const GOOGLE_STATE_COOKIE = "jb_google_state";

export function googleConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export const googleRedirectUri = (appUrl: string) => `${appUrl}/api/auth/google/callback`;

/** The Google page that asks the visitor to choose an account. */
export function googleAuthUrl(clientId: string, redirectUri: string, state: string) {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

/** What we use from Google's userinfo response. */
export interface GoogleProfile {
  sub: string;
  email: string;
  email_verified?: boolean;
  given_name?: string;
  family_name?: string;
  name?: string;
}

/**
 * Checks Google's answer and returns the fields for our users table, or null if it
 * can't be used (no id, no email, or an email Google hasn't verified).
 */
export function profileToUser(profile: Partial<GoogleProfile> | null | undefined) {
  if (!profile?.sub || !profile.email || profile.email_verified !== true) return null;
  const [first, ...rest] = (profile.name ?? "").trim().split(/\s+/);
  return {
    googleSub: profile.sub,
    email: profile.email.trim().toLowerCase(),
    firstName: profile.given_name?.trim() || first || "Customer",
    lastName: profile.family_name?.trim() || rest.join(" "),
  };
}

/** The state cookie holds "<random state>|<path to return to>". */
export function readStateCookie(value: string | undefined) {
  if (!value) return null;
  const at = value.indexOf("|");
  if (at < 1) return null;
  return { state: value.slice(0, at), next: value.slice(at + 1) || "/" };
}

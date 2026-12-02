const BASE = "http://this-site.invalid";

/** Where to go after signing in: a path on this site, or null for anything else (`?next=` can be typed by anyone). */
export function safeNext(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/")) return null;
  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return null;
  }
  // "//evil.com" and "/\evil.com" change the origin; "/.//evil.com" only becomes "//evil.com" once resolved.
  if (url.origin !== BASE || url.pathname.startsWith("//")) return null;
  if (/^\/(auth|admin|api\/)/.test(url.pathname)) return null;
  return url.pathname + url.search + url.hash;
}

/** Link to the sign-in page (or the create-account form) that returns to `next` afterwards. */
export function signInPath(next: string, form: "login" | "register" = "login") {
  const params = new URLSearchParams(form === "login" ? { form, next } : { next });
  return `/auth?${params}`;
}

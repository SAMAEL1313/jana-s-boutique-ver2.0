import { resolveMx } from "node:dns/promises";

export const NO_MAIL_DOMAIN_MESSAGE = "That email domain can't receive mail. Please check the address for typos.";

/** DNS answers that mean the domain really has no mail server. */
const NO_MAIL_CODES = new Set(["ENOTFOUND", "ENODATA"]);

/**
 * True when the email's domain publishes a mail server (MX record), so
 * typos like "gmial.con" are caught. Server-only. If DNS itself fails
 * (offline, timeout) the address is allowed rather than blocking sign-up.
 */
export async function hasMailDomain(email: string): Promise<boolean> {
  const domain = email.slice(email.lastIndexOf("@") + 1);
  try {
    const records = await resolveMx(domain);
    return records.some((r) => r.exchange !== "" && r.exchange !== ".");
  } catch (error) {
    return !NO_MAIL_CODES.has((error as NodeJS.ErrnoException).code ?? "");
  }
}

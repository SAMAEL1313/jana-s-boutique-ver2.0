import { describe, expect, it } from "vitest";
import { googleAuthUrl, profileToUser, readStateCookie } from "@/lib/google";

describe("googleAuthUrl", () => {
  it("asks for the basic profile and returns to our callback", () => {
    const url = new URL(googleAuthUrl("client-1", "https://shop.example/api/auth/google/callback", "abc"));
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(url.searchParams.get("client_id")).toBe("client-1");
    expect(url.searchParams.get("redirect_uri")).toBe("https://shop.example/api/auth/google/callback");
    expect(url.searchParams.get("scope")).toBe("openid email profile");
    expect(url.searchParams.get("state")).toBe("abc");
    expect(url.searchParams.get("response_type")).toBe("code");
  });
});

describe("profileToUser", () => {
  it("uses Google's names and lowercases the email", () => {
    expect(
      profileToUser({ sub: "1", email: "Jana@Example.com", email_verified: true, given_name: "Jana", family_name: "Cruz" })
    ).toEqual({ googleSub: "1", email: "jana@example.com", firstName: "Jana", lastName: "Cruz" });
  });

  it("splits the full name when the parts are missing", () => {
    expect(profileToUser({ sub: "1", email: "a@b.c", email_verified: true, name: "Ana Maria Reyes" })).toMatchObject({
      firstName: "Ana",
      lastName: "Maria Reyes",
    });
    expect(profileToUser({ sub: "1", email: "a@b.c", email_verified: true })).toMatchObject({
      firstName: "Customer",
      lastName: "",
    });
  });

  it("refuses unverified or incomplete profiles", () => {
    expect(profileToUser({ sub: "1", email: "a@b.c", email_verified: false })).toBeNull();
    expect(profileToUser({ sub: "1", email: "a@b.c" })).toBeNull();
    expect(profileToUser({ email: "a@b.c", email_verified: true })).toBeNull();
    expect(profileToUser(null)).toBeNull();
  });
});

describe("readStateCookie", () => {
  it("splits state and return path", () => {
    expect(readStateCookie("s123|/checkout")).toEqual({ state: "s123", next: "/checkout" });
    expect(readStateCookie("s123|")).toEqual({ state: "s123", next: "/" });
  });

  it("refuses missing or malformed values", () => {
    expect(readStateCookie(undefined)).toBeNull();
    expect(readStateCookie("nostate")).toBeNull();
    expect(readStateCookie("|/x")).toBeNull();
  });
});

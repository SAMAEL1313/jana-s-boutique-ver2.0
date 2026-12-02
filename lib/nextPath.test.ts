import { describe, expect, it } from "vitest";
import { safeNext, signInPath } from "@/lib/nextPath";

describe("safeNext", () => {
  it.each(["/", "/checkout", "/profile?tab=account", "/shoes/heels?productId=6"])("keeps %s", (path) => {
    expect(safeNext(path)).toBe(path);
  });

  it.each([
    "https://example.com",
    "//example.com",
    "/\\example.com",
    "/\t/example.com",
    "/.//example.com",
    "/a/..//example.com",
    "javascript:alert(1)",
    "checkout",
    "",
  ])("refuses %j", (value) => {
    expect(safeNext(value)).toBeNull();
  });

  it.each(["/auth?form=login", "/admindashboard", "/admin/orders", "/adminlogin", "/api/account"])("refuses %s", (path) => {
    expect(safeNext(path)).toBeNull();
  });

  it("refuses values that aren't a single string", () => {
    expect(safeNext(undefined)).toBeNull();
    expect(safeNext(["/checkout", "/profile"])).toBeNull();
  });
});

describe("signInPath", () => {
  it("round-trips the next path through the query string", () => {
    const url = new URL(signInPath("/shoes/heels?productId=6"), "http://x");
    expect(url.pathname).toBe("/auth");
    expect(url.searchParams.get("form")).toBe("login");
    expect(safeNext(url.searchParams.get("next"))).toBe("/shoes/heels?productId=6");
  });

  it("opens the create-account form", () => {
    expect(signInPath("/tops", "register")).toBe("/auth?next=%2Ftops");
  });
});

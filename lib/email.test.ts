import { beforeEach, describe, expect, it, vi } from "vitest";

const resolveMx = vi.fn();
vi.mock("node:dns/promises", () => ({ resolveMx: (domain: string) => resolveMx(domain) }));

const { hasMailDomain } = await import("@/lib/email");

const dnsError = (code: string) => Object.assign(new Error(code), { code });

describe("hasMailDomain", () => {
  beforeEach(() => {
    resolveMx.mockReset();
  });

  it("accepts a domain with a mail server", async () => {
    resolveMx.mockResolvedValue([{ exchange: "mx.example.com", priority: 10 }]);
    await expect(hasMailDomain("jane@example.com")).resolves.toBe(true);
    expect(resolveMx).toHaveBeenCalledWith("example.com");
  });

  it("looks up the part after the last @", async () => {
    resolveMx.mockResolvedValue([{ exchange: "mx.b.com", priority: 10 }]);
    await hasMailDomain("odd@name@b.com");
    expect(resolveMx).toHaveBeenCalledWith("b.com");
  });

  it.each(["ENOTFOUND", "ENODATA"])("rejects when DNS answers %s", async (code) => {
    resolveMx.mockRejectedValue(dnsError(code));
    await expect(hasMailDomain("jane@gmial.con")).resolves.toBe(false);
  });

  it.each([[[]], [[{ exchange: ".", priority: 0 }]]])("rejects a domain that says it takes no mail: %j", async (records) => {
    resolveMx.mockResolvedValue(records);
    await expect(hasMailDomain("jane@example.com")).resolves.toBe(false);
  });

  it("allows the address when DNS itself fails", async () => {
    resolveMx.mockRejectedValue(dnsError("ETIMEOUT"));
    await expect(hasMailDomain("jane@example.com")).resolves.toBe(true);
  });
});

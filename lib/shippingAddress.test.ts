import { describe, expect, it } from "vitest";
import { parseShippingAddress, toShippingAddress } from "@/lib/shippingAddress";

const valid = {
  firstName: "Ana",
  lastName: "Cruz",
  address: "12 Mabini St",
  city: "Quezon City",
  province: "Metro Manila",
  zip: "1100",
  phone: "09171234567",
};

describe("parseShippingAddress", () => {
  it("trims fields and defaults the country", () => {
    expect(parseShippingAddress({ ...valid, city: "  Quezon City  " })).toEqual({
      ...valid,
      country: "Philippines",
    });
  });

  it("rejects a missing or blank required field", () => {
    expect(parseShippingAddress({ ...valid, zip: "   " })).toBe("Please fill in all required fields!");
    expect(parseShippingAddress(null)).toBe("Please fill in all required fields!");
  });

  it("rejects fields over 200 characters", () => {
    expect(parseShippingAddress({ ...valid, address: "x".repeat(201) })).toBe("One of the address fields is too long.");
  });
});

describe("toShippingAddress", () => {
  it("returns null for malformed stored values", () => {
    expect(toShippingAddress(null)).toBeNull();
    expect(toShippingAddress([])).toBeNull();
    expect(toShippingAddress({ city: "Manila" })).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { sizePrices } from "@/lib/products";

const row = (size: string, price: string) => ({ size, price });

describe("sizePrices", () => {
  it("turns rows into a size → price map, trimming sizes", () => {
    expect(sizePrices([row(" 50ml ", "1890"), row("100ml", "2990.50")])).toEqual({ "50ml": 1890, "100ml": 2990.5 });
  });

  it("returns an empty map for no rows or only blank rows", () => {
    expect(sizePrices([])).toEqual({});
    expect(sizePrices([row("", ""), row("  ", " ")])).toEqual({});
  });

  it("skips a blank row between filled ones", () => {
    expect(sizePrices([row("50ml", "1890"), row("", ""), row("100ml", "2990")])).toEqual({ "50ml": 1890, "100ml": 2990 });
  });

  it("refuses a price without a size", () => {
    expect(sizePrices([row("", "1890")])).toBe("Every size price needs a size, e.g. 50ml.");
    expect(sizePrices([row("   ", "1890")])).toBe("Every size price needs a size, e.g. 50ml.");
  });

  it("refuses a size listed twice, ignoring case and spaces", () => {
    expect(sizePrices([row("50ml", "1890"), row("50ML", "2000")])).toBe('Size "50ML" is listed twice.');
    expect(sizePrices([row(" 50ml", "1890"), row("50ml ", "2000")])).toBe('Size "50ml" is listed twice.');
  });

  it.each(["", "0", "-5", "abc"])("refuses the price %j", (price) => {
    expect(sizePrices([row("50ml", price)])).toBe('Size "50ml" needs a price above 0.');
  });
});

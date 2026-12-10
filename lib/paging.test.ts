import { describe, expect, it } from "vitest";
import { pageCount, parsePage } from "@/lib/paging";

describe("parsePage", () => {
  it("defaults to the first page of 20", () => {
    expect(parsePage({})).toEqual({ page: 1, pageSize: 20, from: 0, to: 19 });
  });

  it("reads page and size", () => {
    expect(parsePage({ page: "3", pageSize: "10" })).toEqual({ page: 3, pageSize: 10, from: 20, to: 29 });
  });

  it("ignores bad values and caps the size at 100", () => {
    expect(parsePage({ page: "0", pageSize: "-5" })).toEqual({ page: 1, pageSize: 20, from: 0, to: 19 });
    expect(parsePage({ page: "2.5", pageSize: "abc" })).toEqual({ page: 1, pageSize: 20, from: 0, to: 19 });
    expect(parsePage({ page: "1", pageSize: "500" }).pageSize).toBe(100);
  });
});

describe("pageCount", () => {
  it("rounds up and never goes below 1", () => {
    expect(pageCount(0, 20)).toBe(1);
    expect(pageCount(20, 20)).toBe(1);
    expect(pageCount(21, 20)).toBe(2);
  });
});

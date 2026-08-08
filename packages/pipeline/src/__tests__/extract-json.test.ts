import { describe, expect, test } from "bun:test";
import { extractJsonObject } from "../executor.js";

describe("extractJsonObject", () => {
  test("parses raw JSON", () => {
    expect(extractJsonObject('{"a": 1}')).toEqual({ a: 1 });
  });

  test("parses a fenced json block with surrounding prose", () => {
    const text = 'Here is the result:\n```json\n{"category": "fashion", "tags": ["a"]}\n```\nDone.';
    expect(extractJsonObject(text)).toEqual({ category: "fashion", tags: ["a"] });
  });

  test("parses an embedded {…} span in plain text", () => {
    const text = 'result = {"ok": true, "n": 2}; hope this helps';
    expect(extractJsonObject(text)).toEqual({ ok: true, n: 2 });
  });

  test("returns undefined for non-JSON text", () => {
    expect(extractJsonObject("no json here at all")).toBeUndefined();
  });

  test("returns undefined for empty input", () => {
    expect(extractJsonObject("   ")).toBeUndefined();
  });
});

import { describe, it, expect } from "vitest";
import { parseOperations, applyOperations } from "./operations";
import { newDocument, shape, replaceObjects, activeBoard } from "./model";
import { safeEndpoint } from "./network";
describe("validated AI proposals", () => {
  it("accepts bounded typed edits without mutating source", () => {
    const s = shape("rect", 0, 0, 20, 20),
      d = replaceObjects(newDocument(), [s]);
    const op = parseOperations(
      JSON.stringify({
        operations: [
          { type: "move", id: s.id, x: 33, y: 55 },
          { type: "fill", id: s.id, color: "#ffffff" },
        ],
      }),
    );
    const out = applyOperations(d, op);
    expect(activeBoard(d).objects[0].x).toBe(0);
    expect(activeBoard(out).objects[0].x).toBe(33);
  });
  it("rejects unknown operations, locked objects and external paint values", () => {
    expect(() =>
      parseOperations('{"operations":[{"type":"exec","command":"bad"}]}'),
    ).toThrow();
    const s = { ...shape("rect", 0, 0, 10, 10), locked: true };
    expect(() =>
      applyOperations(replaceObjects(newDocument(), [s]), [
        { type: "delete", id: s.id },
      ]),
    ).toThrow();
    expect(() =>
      parseOperations(
        '{"operations":[{"type":"fill","id":"x","color":"url(https://example.com)"}]}',
      ),
    ).toThrow();
  });
  it("requires safe explicitly selected endpoints", () => {
    expect(safeEndpoint("http://127.0.0.1:11434").hostname).toBe("127.0.0.1");
    expect(() => safeEndpoint("http://example.com")).toThrow();
    expect(() => safeEndpoint("https://abc:password@example.com")).toThrow();
  });
});

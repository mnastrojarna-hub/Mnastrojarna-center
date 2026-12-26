import { describe, expect, it } from "vitest";
import { releaseStuckBodyLock } from "./body-lock-guard";

/** Minimální dokument bez DOM knihovny: body se stylem a atributy, querySelector = je otevřená vrstva? */
function fakeDoc(open: boolean) {
  const attrs = new Map<string, string>([["data-scroll-locked", "1"]]);
  const style = { pointerEvents: "none", overflow: "hidden", removeProperty(k: string) { (this as Record<string, unknown>)[k] = ""; } };
  const body = {
    style,
    hasAttribute: (k: string) => attrs.has(k),
    removeAttribute: (k: string) => void attrs.delete(k),
  };
  return { doc: { body, querySelector: () => (open ? {} : null) } as unknown as Document, attrs, style };
}

describe("visící zámek stránky po zavřeném dialogu (2. 12.)", () => {
  it("bez otevřené vrstvy uvolní pointer-events i zámek posunu; s otevřeným dialogem nechá", () => {
    const a = fakeDoc(true);
    expect(releaseStuckBodyLock(a.doc)).toBe(false);
    expect(a.style.pointerEvents).toBe("none");
    const b = fakeDoc(false);
    expect(releaseStuckBodyLock(b.doc)).toBe(true);
    expect(b.style.pointerEvents).toBe("");
    expect(b.attrs.has("data-scroll-locked")).toBe(false);
  });
});

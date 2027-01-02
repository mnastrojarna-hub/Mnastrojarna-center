/** AU28-18: síťové cíle a obsah hlášení jsou popsané dřív, než něco odejde. */
import { describe, expect, it } from "vitest";
import { CAD_ISSUE_DIRECT, CAD_ISSUE_ENDPOINT } from "../issue-report";
import { LIVE_DEFAULT_URL } from "../live/config";
import { networkTargets, networkText, pendingText } from "./network";

describe("síť a hlášení", () => {
  it("seznam uvádí každou adresu, na kterou program sám posílá", () => {
    const t = networkText();
    for (const u of [CAD_ISSUE_ENDPOINT, CAD_ISSUE_DIRECT, LIVE_DEFAULT_URL]) expect(t).toContain(new URL(u).host);
    expect(networkTargets().every((x) => x.when && x.what)).toBe(true);
  });
  it("čekající hlášení se vypíše přesně tak, jak odejde", () => {
    const report = { kind: "bug", source: "cli", version: "1", operation: "kvádr", expected: "a", actual: "b" } as const;
    expect(pendingText([])).toEqual([]);
    expect(JSON.parse(pendingText([{ request: { p_request_id: "x", p_report: report } }])[1])).toEqual(report);
  });
});

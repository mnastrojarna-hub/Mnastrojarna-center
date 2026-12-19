/** Vlna 25, kolo 2 (fix): stavba v GUI během textového běhu a do 5 s po něm patří běhu (hlásí ho běh sám). */
import { describe, expect, it } from "vitest";
import { appRuns } from "@/components/cad/run-host";
import { scriptOwnsBuild } from "@/components/cad/gui-auto-report-browser";

describe("scriptOwnsBuild", () => {
  it("bez běhu ne; běžící skript ano; 5 s po konci ne", async () => {
    expect(scriptOwnsBuild()).toBe(false);
    let done!: () => void;
    const h = appRuns.enqueue({ kind: "script", source: "console", label: "x" }, () => new Promise<void>((r) => (done = r)));
    await new Promise((r) => setTimeout(r, 0));
    expect(scriptOwnsBuild()).toBe(true);
    done();
    await h.done;
    expect(scriptOwnsBuild()).toBe(true);
    expect(scriptOwnsBuild(Date.now() + 6_000)).toBe(false);
  });
});

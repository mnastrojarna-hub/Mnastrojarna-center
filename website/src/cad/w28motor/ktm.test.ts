/** KT28: nálezy z auditu velké sestavy motorky – vlastní malé díly, bez jejích dat. */
import { expect, it } from "vitest";
import { runReal, texts } from "../w26drobnosti/real-run";
import { docNameIssue } from "../drawing-notes-rules";

const bad = (r: { entries: { level?: string; code?: string; text: string }[] }) => r.entries.filter((e) => e.level === "error" || e.level === "warn").map((e) => `${e.code} ${e.text}`);

it("ABS v názvu snímače je brzdový systém, ne plast", () => {
  for (const t of ["Přední snímač ABS", "Držák snímače ABS 10", "Jednotka ABS", "ABS sensor", "ABS-Steuergerät"]) expect(docNameIssue(t), t).toBeNull();
  expect(docNameIssue("Kryt ABS")?.code).toBe("drawing.note-title-data");
});

it("trubka v těsné díře je skutečná kolize, ne šroub bez závitu", async () => {
  const mk = (inner: string) => `nový díl "Trubka"\nmateriál ocel\n${inner}\nnový díl "Deska"\nmateriál ocel\nkvádr 100 100 20 v -50 -50 0\ndíra průchozí 41 v 0 0\nnová sestava "Rám"\nvložit "Trubka" na 0 0 -40\nvložit "Deska" na 0 0 0\nkolize`;
  const [a, b] = [await runReal(mk("trubka 48 40 100")), await runReal(mk("válec 48 100"))];
  expect(a.entries.some((e) => e.code === "clash.real"), texts(a).join("\n")).toBe(true);
  expect(a.entries.some((e) => e.code === "clash.undetermined")).toBe(false);
  expect(b.entries.some((e) => e.code === "clash.undetermined"), texts(b).join("\n")).toBe(true); // plný dřík = možný šroub, zůstává
}, 90_000);

it("píst s příčnou dírou pro čep: souosé tvary a díra v ose nechtějí kótu polohy X = 0", async () => {
  const r = await runReal('nový díl "Píst"\nmateriál hliník\nválec 90 60\nválec 80 30 v 0 0 30 odebrat\nválec 22 100 v 0 -50 15 osa Y odebrat\nválec 40 20 v 0 0 30 přidat\nvýkres nový A3\nvýkres dokótovat');
  expect(bad(r), texts(r).join("\n")).toEqual([]);
}, 90_000);

it("název „C12“ / „C16“ je číslo dílu; ocel a tvrdost v názvu zůstávají nálezem", () => {
  for (const n of ["C12", "C16", "C45", "P02", "C12-1"]) expect(docNameIssue(n), n).toBeNull();
  for (const n of ["Deska C45", "HRC58"]) expect(docNameIssue(n)?.code, n).toBe("drawing.note-title-data");
});
